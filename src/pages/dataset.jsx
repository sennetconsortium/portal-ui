import dynamic from "next/dynamic";
import React, {useContext, useEffect, useState} from "react";
import log from 'xac-loglevel'
import {
    datasetIs,
    eq,
    fetchDataCite,
    getCreationActionRelationName,
    getDatasetTypeDisplay,
    getEntityViewUrl,
    getRequestHeaders
} from "@/components/custom/js/functions";
import {getAncestryData, getEntityData, getServerEntityData, getWritePrivilegeForGroupUuid} from "@/lib/services";
import AppContext from "@/context/AppContext";
import Alert from 'react-bootstrap/Alert';
import {EntityViewHeader} from "@/components/custom/layout/entity/ViewHeader";
import DerivedContext, {DerivedProvider} from "@/context/DerivedContext";
import WarningIcon from '@mui/icons-material/Warning'
import LoadingAccordion from "@/components/custom/layout/LoadingAccordion";
import AppNavbar from "@/components/custom/layout/AppNavbar"
import Description from "@/components/custom/entities/sample/Description";
import FilesDataProducts from "@/components/custom/entities/dataset/FilesDataProducts";
import BulkDataTransfer from "@/components/custom/entities/dataset/BulkDataTransfer";
import {toast} from "react-toastify";
import SenNetSuspense from "@/components/SenNetSuspense";
import ProtocolsWorkflow from "@/components/custom/entities/dataset/ProtocolsWorkflow";
import AssociatedEntity from "@/components/custom/entities/AssociatedEntity";
import AssociatedEntityTable from "@/components/custom/entities/AssociatedEntityTable";
import {Skeleton} from "@mui/material";
import SegmentationMetadata from "@/components/custom/entities/dataset/SegmentationMetadata";
import {getCanonicalUrl, getJsonLDMetaData} from "@/lib/meta";
import {APP_TITLE} from "@/config/config";
import PropTypes from "prop-types";
import {getCookie} from "cookies-next";

const AppFooter = dynamic(() => import("@/components/custom/layout/AppFooter"))
const Attribution = dynamic(() => import("@/components/custom/entities/sample/Attribution"))
const ContributorsContacts = dynamic(() => import("@/components/custom/entities/ContributorsContacts"))
const CreationActionRelationship = dynamic(() => import("@/components/custom/entities/dataset/CreationActionRelationship"))
const Header = dynamic(() => import("@/components/custom/layout/Header"))
const Metadata = dynamic(() => import("@/components/custom/entities/Metadata"))
const Provenance = dynamic(() => import("@/components/custom/entities/Provenance"), {
    loading: () => <LoadingAccordion id="Provenance" title="Provenance" style={{height: '490px'}}/>
})
const SenNetVitessce = dynamic(() => import("@/components/custom/vitessce/SenNetVitessce"))

const SidebarBtn = dynamic(() => import("@/components/SidebarBtn"))

function ViewDataset({initialData, initialCitationData, initialError}) {
    const [data, setData] = useState(initialData)
    const [hasAncestry, setHasAncestry] = useState(false)
    const [citationData, setCitationData] = useState(initialCitationData)
    const [ancestorHasMetadata, setAncestorHasMetadata] = useState(false)
    const [error, setError] = useState(Boolean(initialError))
    const [errorMessage, setErrorMessage] = useState(initialError)
    const [hasWritePrivilege, setHasWritePrivilege] = useState(false)
    const {
        router,
        isRegisterHidden,
        _t,
        cache,
        isPreview,
        getPreviewView,
        isLoggedIn,
        sidebarVisible,
        authorized
    } = useContext(AppContext)
    const [primaryDatasetData, setPrimaryDatasetInfo] = useState(null)
    const [showFilesSection, setShowFilesSection] = useState(null)
    const [hasViz, setHasViz] = useState(eq(initialData?.has_visualization, 'true'))
    const {
        showVitessce,
        initVitessceConfig,
        getAssaySplitData,
        fetchDataProducts, dataProducts,
        fetchProtocolsWorkflow, showProtocolsWorkflow,
        isDerivedContextInitialized
    } = useContext(DerivedContext)
    const [datasetCategories, setDatasetCategories] = useState(null)

    const fetchEntityForMultiAssayInfo = async () => {
        for (let entity of data.ancestors) {
            if (datasetIs.primary(entity.creation_action)) {
                const response = await fetch("/api/find?uuid=" + entity.uuid, getRequestHeaders());
                // convert the data to json
                let primary = await response.json();
                if (!primary.error) {
                    const ancestry = await getAncestryData(primary.uuid)
                    Object.assign(primary, ancestry)
                    setPrimaryDatasetInfo(primary)
                    setDatasetCategories(getAssaySplitData(primary))
                } else {
                    log.error('fetchEntityForMultiAssayInfo', primary.error)
                }
                break;
            }
        }
    }

    useEffect(() => {
        if (data && data.ancestors) {
            fetchDataProducts(data)
            initVitessceConfig(data)

            if (datasetIs.primary(data.creation_action)) {
                setDatasetCategories(getAssaySplitData(data))
            } else {
                fetchEntityForMultiAssayInfo()
            }
        }
    }, [data?.ancestors, authorized])

    useEffect(() => {
        if (isDerivedContextInitialized) {
            fetchProtocolsWorkflow(data)
        }
    }, [data, isDerivedContextInitialized])

    // Fetch entity if SSR didn't provide it
    useEffect(() => {
        const fetchData = async (uuid) => {
            log.info('dataset: getting data...', uuid)

            const _data = await getEntityData(
                uuid,
                ['ancestors', 'descendants']
            )

            if (_data?.error) {
                setError(true)
                setErrorMessage(_data.error)
                setData(false)
                return
            }

            setData(_data)
        }

        const uuid = router.query?.uuid

        if (!uuid) {
            setData(null)
            return
        }

        // SSR already provided dataset
        if (data) {
            return
        }

        fetchData(uuid)
            .catch(log.error)
    }, [router.query?.uuid])

    // Detect redirection and display toast
    useEffect(() => {
        if (!router.query?.redirectedFrom) {
            return
        }

        const message =
            router.query.redirectedFrom.replace(/\/$/, '')

        toast.info(
            `You have been redirected to the unified view for ${message}.`,
            {
                position: 'top-right',
            }
        )
    }, [router.query?.redirectedFrom])

    // Fill in remaining fields when data is available
    useEffect(() => {
        if (!data || data === false) {
            return
        }

        setHasViz(
            eq(data.has_visualization, 'true')
        )

        getAncestryData(
            data.uuid,
            {},
            cache?.entities?.dataset
        )
            .then((ancestry) => {
                // Primary gets processed and updated to QA but the derived dataset is still processed.
                // This could lead to a scenario where the primary has the property has_visualization: false but the processed is true.
                // So let's check that a descendant has_visualization: true
                if (!hasViz) {
                    for (const descendant of ancestry.descendants || []) {
                        if (
                            eq(
                                descendant.has_visualization,
                                'true'
                            )
                        ) {
                            setHasViz(true)
                            break
                        }
                    }
                }

                setData(prev => ({
                    ...prev,
                    ...ancestry
                }))

                setHasAncestry(true)

                for (const ancestor of ancestry.ancestors || []) {
                    if (
                        ancestor.metadata &&
                        Object.keys(ancestor.metadata).length
                    ) {
                        setAncestorHasMetadata(true)
                        break
                    }
                }
            })
            .catch(log.error)

        // Citation
        if (data.doi_url) {
            fetchDataCite(data.doi_url)
                .then(setCitationData)
                .catch(log.error)
        }

        // Write privileges
        getWritePrivilegeForGroupUuid(
            data.group_uuid
        )
            .then(response => {
                setHasWritePrivilege(
                    response.has_write_privs
                )
            })
            .catch(log.error)

    }, [
        data?.uuid,
        cache?.entities?.dataset
    ])

    const toggleFilesSection = ({hasData, filepath, status}) => {
        if (hasData != null && showFilesSection !== true) {
            setShowFilesSection(hasData)
        }
    }

    const SegmentationMetadataBlock = (
        <>
            {data &&
                data.ingest_metadata &&
                data.ingest_metadata.segmentation_metadata?.length > 0 && (
                    <SegmentationMetadata
                        data={data.ingest_metadata.segmentation_metadata}
                    />
                )}
        </>
    )

    const jsonLD =
        data?.status === "Published" &&
        datasetIs.primary(data.creation_action)
            ? getJsonLDMetaData(data, citationData)
            : undefined

    log.info(JSON.stringify(getJsonLDMetaData(data, citationData), null, 2))
    if (isPreview(data, error)) {
        return getPreviewView(data)
    } else {
        return (
            <>
                {data &&
                    <Header
                        title={`${data.sennet_id || ''} | Dataset | ${APP_TITLE}`}
                        description={data.description || data.title}
                        jsonLD={jsonLD}
                        canonical={getCanonicalUrl(data)}
                    />
                }

                <AppNavbar hidden={isRegisterHidden} signoutHidden={false}/>

                {error &&
                    <div><Alert variant='warning'>{_t(errorMessage)}</Alert></div>
                }

                {data && !error &&
                    <div className="container-fluid">
                        {/*Processed/Component dataset alert*/}
                        {!datasetIs.primary(data.creation_action) &&
                            <Alert className={'mt-4'} variant='info'><WarningIcon/> You are viewing a&nbsp;
                                <code>{getCreationActionRelationName(data.creation_action)}</code>.&nbsp;
                                {primaryDatasetData && (
                                    <>
                                        <span>To view the <code>Primary Dataset</code>, visit &nbsp;</span>
                                        <a href={getEntityViewUrl('dataset', primaryDatasetData.uuid, {}, {})}>{primaryDatasetData.sennet_id}</a>
                                    </>
                                )}
                            </Alert>
                        }

                        {/*Banner for Multi Assaay Datasets when a user has been redirected*/}
                        {router.query.redirectedFrom && datasetIs.primary(data.creation_action) && datasetCategories && (datasetCategories.component.length > 0) &&
                            <Alert className={'mt-4'} variant='info'><WarningIcon/>
                                You have been redirect to
                                the <code>{getCreationActionRelationName(data.creation_action)}</code>, which contains
                                the following <code>Component Dataset(s)</code>:&nbsp;
                                {datasetCategories.component.map((component, index) => {
                                    return (<>
                                            <span>{component.dataset_type}</span>
                                            {index < datasetCategories.component.length - 1 && ', '}
                                        </>
                                    )
                                })}
                            </Alert>
                        }

                        <div className={`row flex-nowrap entity-body g-0 ${sidebarVisible ? 'has-sidebarOpened' : ''}`}>
                            <div className="col-auto p-0">
                                <div id="sidebar"
                                     className="collapse collapse-horizontal sticky-top custom-sticky">
                                    <ul id="sidebar-nav" className="nav list-group  text-sm-start">
                                        <li className="nav-item">
                                            <a href="#Summary"
                                               className="nav-link "
                                               data-bs-parent="#sidebar">Summary</a>
                                        </li>
                                        {datasetCategories && (datasetCategories.component.length > 0) &&
                                            <li className="nav-item">
                                                <a href="#multi-assay-relationship"
                                                   className="nav-link "
                                                   data-bs-parent="#sidebar">Multi-Assay Relationship</a>
                                            </li>
                                        }

                                        {isLoggedIn() && data.upload &&
                                            <li className="nav-item">
                                                <a href="#AssociatedEntity--Upload"
                                                   className="nav-link"
                                                   data-bs-parent="#sidebar">Associated Upload</a>
                                            </li>
                                        }
                                        {data.collections && data.collections.length > 0 && (
                                            <li className="nav-item">
                                                <a href="#Collections"
                                                   className="nav-link"
                                                   data-bs-parent="#sidebar">Associated Collections</a>
                                            </li>
                                        )}
                                        {data.publications && data.publications.length > 0 && (
                                            <li className="nav-item">
                                                <a href="#Publications"
                                                   className="nav-link"
                                                   data-bs-parent="#sidebar">Associated Publications</a>
                                            </li>
                                        )}
                                        {hasViz &&
                                            <li className="nav-item">
                                                <a href="#Visualization"
                                                   className="nav-link"
                                                   data-bs-parent="#sidebar">Visualization</a>
                                            </li>
                                        }

                                        {showProtocolsWorkflow && <li className="nav-item">
                                            <a href="#Protocols-Workflow-Details"
                                               className="nav-link"
                                               data-bs-parent="#sidebar">Protocols & Workflow Details</a>
                                        </li>}
                                        <li className="nav-item">
                                            <a href="#Provenance"
                                               className="nav-link"
                                               data-bs-parent="#sidebar">Provenance</a>
                                        </li>

                                        {!!((data.metadata && Object.keys(data.metadata).length || ancestorHasMetadata)) &&
                                            <li className="nav-item">
                                                <a href="#Metadata"
                                                   className="nav-link"
                                                   data-bs-parent="#sidebar">Metadata</a>
                                            </li>
                                        }

                                        {data && showFilesSection && <li className="nav-item">
                                            <a href="#files-data-products"
                                               className="nav-link "
                                               data-bs-parent="#sidebar">Files</a>
                                        </li>}

                                        <li className="nav-item">
                                            <a href="#bulk-data-transfer"
                                               className="nav-link "
                                               data-bs-parent="#sidebar">Bulk Data Transfer</a>
                                        </li>

                                        {!!(data.contributors && Object.keys(data.contributors).length) &&
                                            <li className="nav-item">
                                                <a href="#Contributors"
                                                   className="nav-link"
                                                   data-bs-parent="#sidebar">Contributors</a>
                                            </li>
                                        }
                                        <li className="nav-item">
                                            <a href="#Attribution"
                                               className="nav-link"
                                               data-bs-parent="#sidebar">Attribution</a>
                                        </li>
                                    </ul>
                                </div>
                            </div>

                            <main className="col m-md-3 entity-details">
                                <SidebarBtn/>

                                <EntityViewHeader data={data}
                                                  uniqueHeader={getDatasetTypeDisplay(data)}
                                                  entity={"dataset"}
                                                  hasWritePrivilege={hasWritePrivilege || false}/>

                                <div className="row">
                                    <div className="col-12">
                                        {/*Description*/}
                                        <Description
                                            primaryDateTitle={data.published_timestamp ? ("Publication Date") : ("Creation Date")}
                                            primaryDate={data.published_timestamp ? (data.published_timestamp) : (data.created_timestamp)}
                                            labId={data.lab_dataset_id}
                                            citationData={citationData}
                                            secondaryDateTitle="Last Touch"
                                            secondaryDate={data.last_modified_timestamp}
                                            data={data}/>

                                        {/*Multi Assay Relationship*/}
                                        {datasetCategories && (datasetCategories.component.length > 0) &&
                                            <CreationActionRelationship entity={data} data={datasetCategories}/>
                                        }

                                        {/*Upload*/}
                                        {isLoggedIn() && data.upload &&
                                            <AssociatedEntity data={data.upload} currentEntity={data.entity_type}
                                                              grammar="is contained in the data"/>}

                                        {/*Collections*/}
                                        {data.collections && data.collections.length > 0 && (
                                            <AssociatedEntityTable id="Collections" propertyName={'collections'}
                                                                   data={data}/>
                                        )}

                                        {/*Publications*/}
                                        {data.publications && data.publications.length > 0 && (
                                            <AssociatedEntityTable id="Publications" propertyName={'publications'}
                                                                   data={data}/>
                                        )}

                                        {/* Vitessce */}
                                        {data && hasViz && <SenNetSuspense showChildren={showVitessce}
                                                                           suspenseElements={<>

                                                                               <Skeleton width={'20%'}/>
                                                                               <Skeleton width={'60%'}/>
                                                                               <Skeleton variant="rounded"
                                                                                         className={'mt-2 mb-2'}
                                                                                         height={700}/>
                                                                               {/* This is a static block and already read for showing, so show it
                                                                                while loading vitessce */}
                                                                               {SegmentationMetadataBlock}
                                                                           </>}
                                                                           id="Visualization" title="Visualization"
                                                                           style={{minHeight: '800px'}}>
                                            <SenNetVitessce/>
                                            {SegmentationMetadataBlock}
                                        </SenNetSuspense>}

                                        {showProtocolsWorkflow && <ProtocolsWorkflow data={data}/>}

                                        {/*Provenance*/}
                                        <Provenance data={data} hasAncestry={hasAncestry}/>

                                        {/*Metadata*/}
                                        {/*Datasets have their metadata inside "metadata.metadata"*/}
                                        {!!((data.metadata && Object.keys(data.metadata).length) || ancestorHasMetadata) &&
                                            <Metadata
                                                data={data}
                                                metadata={data?.metadata}
                                                mappedMetadata={data?.cedar_mapped_metadata}
                                            />
                                        }

                                        {/*Data Products*/}
                                        {data &&
                                            <FilesDataProducts setShowFilesSection={toggleFilesSection}
                                                               showFilesSection={showFilesSection} data={data}
                                                               dataProducts={dataProducts}/>
                                        }

                                        {datasetCategories &&
                                            <BulkDataTransfer data={datasetCategories} currentEntity={data}/>
                                        }

                                        {/*Contributors*/}
                                        {!!(data.contributors && Object.keys(data.contributors).length) &&
                                            <ContributorsContacts title={'Contributors'} data={data.contributors}/>
                                        }

                                        {/*Attribution*/}
                                        <Attribution data={data}/>

                                    </div>
                                </div>
                            </main>
                        </div>
                    </div>
                }
                <AppFooter/>
            </>
        )
    }
}

export async function getServerSideProps(context) {
    const {uuid} = context.query
    if (!uuid) {
        return {
            notFound: true,
        }
    }
    const token = getCookie('groups_token', {
        req: context.req,
        res: context.res
    })

    try {
        const initialData = await getServerEntityData(
            uuid,
            token,
            ['ancestors', 'descendants']
        )

        let initialCitationData = null

        if (initialData?.doi_url) {
            try {
                initialCitationData = await fetchDataCite(
                    initialData.doi_url
                )
            } catch (e) {
                log.error(
                    'Failed to fetch citation data',
                    e
                )
            }
        }

        return {
            props: {
                initialData,
                initialCitationData,
                initialError: null
            }
        }
    } catch (e) {
        return {
            props: {
                initialData: null,
                initialCitationData: null,
                initialError: e.message
            }
        }
    }
}

ViewDataset.withWrapper = function (page) {
    return <DerivedProvider>{page}</DerivedProvider>
}

ViewDataset.propTypes = {
    initialData: PropTypes.object,
    initialCitationData: PropTypes.string,
    initialError: PropTypes.string
}

export default ViewDataset
